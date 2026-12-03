"use client";

// Printable invoice (for the customer) and job card (for the workshop: no prices, with measurements).
//   /print/?id=<order id>&kind=invoice|job
import { useQuery } from "@tanstack/react-query";
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from "@satin/shared";
import { Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { date, money } from "@/components/kit";
import { MeasurementValues } from "@/components/measurement-values";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { OrderDetail, Settings } from "@/lib/types";

function PrintDoc() {
  const params = useSearchParams();
  const id = params.get("id");
  const job = params.get("kind") === "job";
  const { data: o } = useQuery({ queryKey: ["order", id], queryFn: () => api.get<OrderDetail>(`/orders/${id}`), enabled: !!id });
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/settings") });
  if (!o) return <p className="p-8 text-sm text-muted-foreground">Loading…</p>;

  const c = o.customer;
  const paid = o.payments.filter((p) => p.status === "CAPTURED");
  const measured = o.measurements.filter((m) => m.submittedAt);
  const subtotal = o.items.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);

  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-[13px] text-neutral-900 print:max-w-none print:p-0">
      <div className="mb-6 flex justify-end gap-2 print:hidden">
        <Button variant="outline" onClick={() => window.close()}>Close</Button>
        <Button onClick={() => window.print()}><Printer /> Print / Save PDF</Button>
      </div>

      <header className="flex items-start justify-between border-b pb-5">
        <div>
          <p className="font-heading text-2xl tracking-[0.25em] uppercase">{settings?.businessName ?? "Satin by Sukhmani"}</p>
          <p className="mt-1 text-xs text-neutral-500">Hand-embroidered Indian couture, made to order</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{job ? "Job card" : "Invoice"}</p>
          <p>{o.number}</p>
          <p className="text-neutral-500">{date(o.orderDate)}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 border-b py-5">
        <div>
          <p className="mb-1 text-[11px] tracking-widest text-neutral-500 uppercase">{job ? "Customer" : "Billed to"}</p>
          <p className="font-medium">{c.name}</p>
          {!job && c.address && <p className="whitespace-pre-line">{c.address}</p>}
          <p>{[c.city, c.country].filter(Boolean).join(", ")}</p>
          {c.phone && <p>{c.phone}</p>}
          {!job && c.email && <p>{c.email}</p>}
        </div>
        <div className="text-right">
          <p className="mb-1 text-[11px] tracking-widest text-neutral-500 uppercase">Order</p>
          <p className="font-medium">{o.title}</p>
          <p>Status: {ORDER_STATUS_LABELS[o.status]}</p>
          {o.deliveryDate && <p>Delivery: <strong>{date(o.deliveryDate)}</strong></p>}
          {o.eventDate && <p>Event: {date(o.eventDate)}</p>}
        </div>
      </section>

      <table className="my-5 w-full">
        <thead>
          <tr className="border-b text-left text-[11px] tracking-widest text-neutral-500 uppercase">
            <th className="py-2">Piece</th>
            <th className="py-2">Size</th>
            <th className="py-2 text-right">Qty</th>
            {!job && <th className="py-2 text-right">Price</th>}
            {!job && <th className="py-2 text-right">Amount</th>}
          </tr>
        </thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.id} className="border-b align-top">
              <td className="py-2">
                <p className="font-medium">{i.name}</p>
                {i.notes && <p className="text-neutral-600">{i.notes}</p>}
              </td>
              <td className="py-2">{i.size === "CUSTOM" ? "Custom (see measurements)" : i.size}</td>
              <td className="py-2 text-right">{i.quantity}</td>
              {!job && <td className="py-2 text-right">{money(i.unitPriceMinor, o.currency)}</td>}
              {!job && <td className="py-2 text-right">{money(i.unitPriceMinor * i.quantity, o.currency)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {!job && (
        <section className="ml-auto w-72 space-y-1">
          <Row label="Subtotal" value={money(subtotal, o.currency)} />
          {o.shippingMinor > 0 && <Row label="Shipping" value={money(o.shippingMinor, o.currency)} />}
          {o.discountMinor > 0 && <Row label="Discount" value={`− ${money(o.discountMinor, o.currency)}`} />}
          <Row label="Total" value={money(o.money.total, o.currency)} strong />
          {paid.map((p) => (
            <Row key={p.id} label={`Paid ${date(p.paidAt ?? p.createdAt)} · ${PAYMENT_METHOD_LABELS[p.method]}`} value={`− ${money(p.amountMinor, p.currency)}`} />
          ))}
          <Row label="Balance due" value={money(o.money.balance, o.currency)} strong />
        </section>
      )}

      {job && (
        <section className="space-y-4">
          {measured.length > 0 ? (
            measured.map((m) => (
              <div key={m.id}>
                <p className="mb-2 text-[11px] tracking-widest text-neutral-500 uppercase">Measurements · {date(m.submittedAt)}</p>
                <MeasurementValues m={m} />
                {m.customerNotes && <p className="mt-2">Customer notes: {m.customerNotes}</p>}
              </div>
            ))
          ) : (
            <p className="text-neutral-500">No measurements on file.</p>
          )}
          <div className="grid grid-cols-3 gap-4 pt-6">
            {["Cutting", "Embroidery", "Stitching", "Finishing", "Quality check", "Packed"].map((s) => (
              <p key={s} className="border-t pt-1 text-[11px] text-neutral-500">{s} — date / initials</p>
            ))}
          </div>
        </section>
      )}

      {o.notes && (
        <section className="mt-6 border-t pt-4">
          <p className="mb-1 text-[11px] tracking-widest text-neutral-500 uppercase">Notes</p>
          <p className="whitespace-pre-line">{o.notes}</p>
        </section>
      )}
      {!job && <p className="mt-10 text-center text-xs text-neutral-500">Thank you for choosing {settings?.businessName ?? "Satin by Sukhmani"}.</p>}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t pt-1 font-semibold" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function PrintPage() {
  return (
    <Suspense>
      <PrintDoc />
    </Suspense>
  );
}
