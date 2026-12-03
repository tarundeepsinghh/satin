// Small building blocks shared by every admin page.
import { formatMoney, ORDER_STATUS_LABELS, type OrderStatus } from "@satin/shared";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-heading text-3xl tracking-wide text-primary">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<OrderStatus, string> = {
  ENQUIRY: "bg-sky-100 text-sky-900",
  CONFIRMED: "bg-secondary text-secondary-foreground",
  IN_PRODUCTION: "bg-amber-100 text-amber-900",
  READY: "bg-emerald-100 text-emerald-900",
  SHIPPED: "bg-indigo-100 text-indigo-900",
  DELIVERED: "bg-muted text-muted-foreground",
  CANCELLED: "bg-red-100 text-red-800 line-through",
};
export const STATUS_COLORS: Record<OrderStatus, string> = {
  ENQUIRY: "#0ea5e9", CONFIRMED: "#9c5e6d", IN_PRODUCTION: "#d97706", READY: "#059669", SHIPPED: "#4f46e5", DELIVERED: "#94a3b8", CANCELLED: "#ef4444",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge className={cn("border-0 font-medium", STATUS_STYLES[status])}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export const money = (minor: number | null | undefined, currency = "INR") => formatMoney(minor ?? 0, currency);
export const date = (iso: string | null | undefined, pattern = "d MMM yyyy") => (iso ? format(parseISO(iso), pattern) : "—");
export const todayIso = () => format(new Date(), "yyyy-MM-dd");

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label>{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Native select styled like shadcn inputs — reliable on phones and with forms. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <p className="font-heading text-lg text-primary">{title}</p>
      {children && <div className="mt-2 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "warn" }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={cn("mt-1 font-heading text-2xl text-primary", tone === "good" && "text-emerald-700", tone === "warn" && "text-amber-700")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Turns a zod error into { field: message } for inline form errors. */
export function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}
