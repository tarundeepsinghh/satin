"use client";

import { customerSchema } from "@satin/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field, fieldErrors } from "@/components/kit";
import { FormDialog, str } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { Customer } from "@/lib/types";

export function CustomerDialog({
  open, onOpenChange, customer, onSaved,
}: { open: boolean; onOpenChange: (o: boolean) => void; customer?: Customer | null; onSaved?: (c: Customer) => void }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body: unknown) => (customer ? api.patch<Customer>(`/customers/${customer.id}`, body) : api.post<Customer>("/customers", body)),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ["customers"] });
      void qc.invalidateQueries({ queryKey: ["customer"] });
      onSaved?.(c);
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={customer ? "Edit customer" : "New customer"}
      wide
      onSubmit={(form) => {
        const parsed = customerSchema.safeParse(Object.fromEntries(["name", "phone", "email", "country", "city", "address", "notes"].map((k) => [k, str(form, k)])));
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        return save.mutateAsync(parsed.data);
      }}
    >
      {(errors) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name} className="sm:col-span-2">
            <Input name="name" defaultValue={customer?.name} autoFocus />
          </Field>
          <Field label="Phone / WhatsApp" hint="Include the country code for customers abroad (+44…)" error={errors.phone}>
            <Input name="phone" type="tel" defaultValue={customer?.phone ?? ""} />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input name="email" type="email" defaultValue={customer?.email ?? ""} />
          </Field>
          <Field label="City" error={errors.city}>
            <Input name="city" defaultValue={customer?.city ?? ""} />
          </Field>
          <Field label="Country" error={errors.country}>
            <Input name="country" defaultValue={customer?.country ?? "India"} />
          </Field>
          <Field label="Address" error={errors.address} className="sm:col-span-2">
            <Textarea name="address" rows={2} defaultValue={customer?.address ?? ""} />
          </Field>
          <Field label="Notes" error={errors.notes} className="sm:col-span-2">
            <Textarea name="notes" rows={2} defaultValue={customer?.notes ?? ""} placeholder="Prefers pastels; sister of Harleen" />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}
