"use client";

import { CURRENCIES, type Currency, ORDER_STATUS_LABELS, ORDER_STATUSES, orderCreateSchema, type OrderStatus, SIZES, type Size } from "@satin/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CustomerDialog } from "@/components/customer-dialog";
import { Field, fieldErrors, money, NativeSelect, todayIso } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { Customer, OrderDetail } from "@/lib/types";

interface ItemRow { key: number; name: string; size: Size; quantity: string; price: string; notes: string }
let nextKey = 1;
const blankItem = (): ItemRow => ({ key: nextKey++, name: "", size: "M", quantity: "1", price: "", notes: "" });
const toMinor = (v: string) => Math.round(Number((v || "0").replace(/,/g, "")) * 100);

export function OrderForm({ order }: { order?: OrderDetail }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [customerId, setCustomerId] = useState(order?.customerId ?? "");
  const [newCustomer, setNewCustomer] = useState(false);
  const [title, setTitle] = useState(order?.title ?? "");
  const [status, setStatus] = useState<OrderStatus>(order?.status ?? "CONFIRMED");
  const [currency, setCurrency] = useState<Currency>(order?.currency ?? "INR");
  const [orderDate, setOrderDate] = useState(order?.orderDate ?? todayIso());
  const [deliveryDate, setDeliveryDate] = useState(order?.deliveryDate ?? "");
  const [eventDate, setEventDate] = useState(order?.eventDate ?? "");
  const [isCustomSize, setCustomSize] = useState(order?.isCustomSize ?? false);
  const [shipping, setShipping] = useState(order ? String(order.shippingMinor / 100) : "");
  const [discount, setDiscount] = useState(order ? String(order.discountMinor / 100) : "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [items, setItems] = useState<ItemRow[]>(
    order?.items.map((i) => ({ key: nextKey++, name: i.name, size: i.size, quantity: String(i.quantity), price: String(i.unitPriceMinor / 100), notes: i.notes ?? "" })) ?? [blankItem()],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const customers = useQuery({ queryKey: ["customers", ""], queryFn: () => api.get<Customer[]>("/customers") });
  const save = useMutation({
    mutationFn: (body: unknown) => (order ? api.patch<{ id: string }>(`/orders/${order.id}`, body) : api.post<{ id: string }>("/orders", body)),
    onSuccess: async (saved) => {
      await qc.invalidateQueries({ queryKey: ["orders"] });
      await qc.invalidateQueries({ queryKey: ["order"] });
      await qc.invalidateQueries({ queryKey: ["calendar"] });
      router.push(`/orders/view/?id=${saved.id}`);
    },
  });

  const itemsTotal = items.reduce((sum, i) => sum + Number(i.quantity || 0) * toMinor(i.price), 0);
  const total = itemsTotal + toMinor(shipping) - toMinor(discount);
  const setItem = (key: number, patch: Partial<ItemRow>) => setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = orderCreateSchema.safeParse({
      customerId, title, status, currency, orderDate, deliveryDate, eventDate, isCustomSize, notes,
      shippingMinor: toMinor(shipping), discountMinor: toMinor(discount),
      items: items.map((i) => ({ name: i.name, size: i.size, quantity: Number(i.quantity), unitPriceMinor: toMinor(i.price), notes: i.notes })),
    });
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error.issues);
      if (parsed.error.issues.some((i) => i.path[0] === "items")) errs.items = "Each item needs a name, quantity and price.";
      setErrors(errs);
      return;
    }
    setErrors({});
    save.mutate(parsed.data);
  }

  return (
    <>
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3">
      <div className="grid gap-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-primary">Customer & order</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer" error={errors.customerId ? "Choose a customer" : undefined} className="sm:col-span-2">
              <div className="flex gap-2">
                <NativeSelect value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">Choose a customer…</option>
                  {customers.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.phone ? ` · ${c.phone}` : ""}
                      {c.city ? ` · ${c.city}` : ""}
                    </option>
                  ))}
                </NativeSelect>
                <Button type="button" variant="outline" onClick={() => setNewCustomer(true)}>
                  <Plus /> New
                </Button>
              </div>
            </Field>
            <Field label="Order title" hint="What you'll call it in the workshop" error={errors.title} className="sm:col-span-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ivory anarkali for Simran's reception" />
            </Field>
            <Field label="Status">
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_LABELS[s]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Currency" hint="Use the customer's currency for orders from abroad">
              <NativeSelect value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Order date" error={errors.orderDate}>
              <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
            </Field>
            <Field label="Delivery date" hint="Reminders are set from this date" error={errors.deliveryDate}>
              <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </Field>
            <Field label="Customer's event date" hint="Wedding, reception… (optional)" error={errors.eventDate}>
              <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={isCustomSize} onChange={(e) => setCustomSize(e.target.checked)} />
              Made to measure (custom size)
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-primary">Pieces</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {items.map((i, idx) => (
              <div key={i.key} className="grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_90px_70px_110px_auto]">
                <Input className="col-span-2 sm:col-span-1" aria-label={`Piece ${idx + 1} name`} placeholder="Gulnaar lehenga set" value={i.name} onChange={(e) => setItem(i.key, { name: e.target.value })} />
                <NativeSelect aria-label="Size" value={i.size} onChange={(e) => setItem(i.key, { size: e.target.value as Size })}>
                  {SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s === "FREE" ? "Free size" : s === "CUSTOM" ? "Custom" : s}
                    </option>
                  ))}
                </NativeSelect>
                <Input aria-label="Quantity" inputMode="numeric" value={i.quantity} onChange={(e) => setItem(i.key, { quantity: e.target.value })} />
                <Input aria-label={`Price (${currency})`} inputMode="decimal" placeholder="Price" value={i.price} onChange={(e) => setItem(i.key, { price: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" aria-label="Remove piece" disabled={items.length === 1} onClick={() => setItems((rows) => rows.filter((r) => r.key !== i.key))}>
                  <Trash2 />
                </Button>
                <Input className="col-span-2 sm:col-span-5" placeholder="Notes for this piece (colour, changes…)" value={i.notes} onChange={(e) => setItem(i.key, { notes: e.target.value })} />
              </div>
            ))}
            {errors.items && <p className="text-xs text-destructive">{errors.items}</p>}
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => setItems((rows) => [...rows, blankItem()])}>
              <Plus /> Add piece
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-primary">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Trial on 12th, customer wants a deeper back…" />
          </CardContent>
        </Card>
      </div>

      <div>
        <Card className="lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle className="font-heading text-xl text-primary">Total</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pieces</span>
              <span>{money(itemsTotal, currency)}</span>
            </div>
            <Field label={`Shipping (${currency})`}>
              <Input inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} placeholder="0" />
            </Field>
            <Field label={`Discount (${currency})`}>
              <Input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
            </Field>
            <div className="flex justify-between border-t pt-3 text-base">
              <span className="font-medium">Order total</span>
              <span className="font-heading text-xl text-primary">{money(total, currency)}</span>
            </div>
            <Button type="submit" size="lg" disabled={save.isPending}>
              {save.isPending ? "Saving…" : order ? "Save changes" : "Create order"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              Cancel
            </Button>
          </CardContent>
        </Card>
      </div>
    </form>
    {/* Outside the order <form>: React events bubble through portals, so nested forms would submit both. */}
    <CustomerDialog open={newCustomer} onOpenChange={setNewCustomer} onSaved={(c) => setCustomerId(c.id)} />
    </>
  );
}
