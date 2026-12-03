"use client";

import { WAGE_TYPE_LABELS, WAGE_TYPES, wagePaymentSchema, WORKER_SKILLS, workerSchema } from "@satin/shared";
import { useMutation } from "@tanstack/react-query";
import { useInvalidateMoney } from "@/components/dialogs";
import { FormDialog, minorOf, str } from "@/components/form-dialog";
import { Field, fieldErrors, money, NativeSelect, todayIso } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { Worker } from "@/lib/types";

export const skillLabel = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export function WorkerDialog({ open, onOpenChange, worker }: { open: boolean; onOpenChange: (o: boolean) => void; worker?: Worker | null }) {
  const refresh = useInvalidateMoney();
  const save = useMutation({
    mutationFn: (body: unknown) => (worker ? api.patch(`/workers/${worker.id}`, body) : api.post("/workers", body)),
    onSuccess: () => refresh(),
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={worker ? `Edit ${worker.name}` : "Add a karigar"}
      onSubmit={(form) => {
        const parsed = workerSchema.safeParse({
          name: str(form, "name"), phone: str(form, "phone"), skill: str(form, "skill"), wageType: str(form, "wageType"),
          rateMinor: minorOf(form, "rate"), active: worker ? form.get("active") === "on" : true, notes: str(form, "notes"),
        });
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        return save.mutateAsync(parsed.data);
      }}
    >
      {(errors) => (
        <>
          <Field label="Name" error={errors.name}>
            <Input name="name" defaultValue={worker?.name} autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" error={errors.phone}>
              <Input name="phone" type="tel" defaultValue={worker?.phone ?? ""} />
            </Field>
            <Field label="Craft" error={errors.skill}>
              <NativeSelect name="skill" defaultValue={worker?.skill ?? "EMBROIDERY"}>
                {WORKER_SKILLS.map((s) => (
                  <option key={s} value={s}>
                    {skillLabel(s)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Paid" error={errors.wageType}>
              <NativeSelect name="wageType" defaultValue={worker?.wageType ?? "PER_PIECE"}>
                {WAGE_TYPES.map((w) => (
                  <option key={w} value={w}>
                    {WAGE_TYPE_LABELS[w]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Usual rate (₹)" hint="Per piece, day or month" error={errors.rateMinor}>
              <Input name="rate" inputMode="decimal" defaultValue={worker ? String(worker.rateMinor / 100) : undefined} />
            </Field>
          </div>
          <Field label="Notes" error={errors.notes}>
            <Textarea name="notes" rows={2} defaultValue={worker?.notes ?? ""} />
          </Field>
          {worker && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={worker.active} className="size-4 accent-primary" />
              Currently working with us
            </label>
          )}
        </>
      )}
    </FormDialog>
  );
}

export function WagePaymentDialog({ open, onOpenChange, worker }: { open: boolean; onOpenChange: (o: boolean) => void; worker: Worker }) {
  const refresh = useInvalidateMoney();
  const pay = useMutation({ mutationFn: (body: unknown) => api.post("/workers/wage-payments", body), onSuccess: () => refresh() });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Pay ${worker.name}`}
      description={worker.balance > 0 ? `${money(worker.balance)} is owed for logged work.` : "Nothing is owed right now — this will be an advance."}
      submitLabel="Record payment"
      onSubmit={(form) => {
        const parsed = wagePaymentSchema.safeParse({
          workerId: worker.id, amountMinor: minorOf(form, "amount"), paidOn: str(form, "paidOn"), method: str(form, "method"), notes: str(form, "notes"),
        });
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        return pay.mutateAsync(parsed.data);
      }}
    >
      {(errors) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)" error={errors.amountMinor}>
              <Input name="amount" inputMode="decimal" defaultValue={worker.balance > 0 ? String(worker.balance / 100) : undefined} autoFocus />
            </Field>
            <Field label="Paid on" error={errors.paidOn}>
              <Input name="paidOn" type="date" defaultValue={todayIso()} />
            </Field>
          </div>
          <Field label="Method">
            <NativeSelect name="method" defaultValue="CASH">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="OTHER">Other</option>
            </NativeSelect>
          </Field>
          <Field label="Notes" error={errors.notes}>
            <Input name="notes" placeholder="Week of 3–9 Dec" />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
