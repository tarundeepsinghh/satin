"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * A dialog wrapping a plain <form>. `onSubmit` gets the FormData; return a record of field errors
 * to show them inline, or a promise (the dialog closes when it resolves).
 */
export function FormDialog({
  open, onOpenChange, title, description, submitLabel = "Save", onSubmit, children, wide,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel?: string;
  onSubmit: (form: FormData) => Promise<unknown> | Record<string, string> | void;
  children: React.ReactNode | ((errors: Record<string, string>) => React.ReactNode);
  wide?: boolean;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setErrors({});
        onOpenChange(o);
      }}
    >
      <DialogContent className={wide ? "sm:max-w-2xl" : "sm:max-w-md"}>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            e.stopPropagation(); // dialogs render in a portal but React still bubbles to any parent form
            const result = onSubmit(new FormData(e.currentTarget));
            if (result instanceof Promise) {
              setBusy(true);
              try {
                await result;
                setErrors({});
                onOpenChange(false);
              } catch {
                // the API error is already shown as a toast
              } finally {
                setBusy(false);
              }
            } else if (result) {
              setErrors(result);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="font-heading text-xl text-primary">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="grid max-h-[65vh] gap-4 overflow-y-auto px-0.5 py-1">{typeof children === "function" ? children(errors) : children}</div>
          {errors.form && <p className="text-sm text-destructive">{errors.form}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A button that asks before doing something destructive. */
export function ConfirmButton({
  title, description, confirmLabel = "Delete", onConfirm, children, ...button
}: {
  title: string; description?: string; confirmLabel?: string; onConfirm: () => Promise<unknown>;
} & React.ComponentProps<typeof Button>) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button type="button" {...button} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl text-primary">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } catch {
                  // toast already shown
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Reads a form field as a trimmed string ('' when missing). */
export const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** Reads a money field typed in major units (₹1,250.50) as minor units. */
export const minorOf = (form: FormData, key: string) => {
  const v = str(form, key).replace(/,/g, "");
  return v === "" ? NaN : Math.round(Number(v) * 100);
};
